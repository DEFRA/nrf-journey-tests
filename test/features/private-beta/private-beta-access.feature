@regression
Feature: Private beta access

  The Before hook gives every scenario private beta access, unless the scenario
  is tagged @without-private-beta-access.

  Scenario: Entering an email address on the access page takes the user to the start page
    Given I am on the private beta access page
    When I enter "nrfjourneytests@gmail.com" as my email address to access the service
    Then I should be on the start page

  Scenario: Adding and removing a private beta user in the admin
    Given I am on the private beta users list in the admin
    When I add a new email address to the private beta users for a request by "Ada Lovelace" in "NRF2-1600"
    Then the new email address is on the private beta users list, requested by "Ada Lovelace" for "NRF2-1600"
    When I remove the new email address from the private beta users for a request by "Tim Berners-Lee" in "NRF2-1700"
    Then the new email address is not on the private beta users list

  @without-private-beta-access
  Scenario Outline: A user without access who opens the <page name> page is asked for their email address, and returns to it
    Given I open the "<path>" page without private beta access
    Then I should be on the private beta access page
    When I enter "nrfjourneytests@gmail.com" as my email address to access the service
    Then I should be taken to "<path>"

    Examples:
      | page name     | path           |
      | cookies       | /cookies       |
      | accessibility | /accessibility |

  @without-private-beta-access
  Scenario: An email address typed in upper case gives access
    Given I am on the private beta access page
    When I enter "NRFJOURNEYTESTS@GMAIL.COM" as my email address to access the service
    Then I should be on the start page

  Scenario: When access has run out, entering the email address again returns the user to their page with its answers
    Given I have a quote ready to submit
    When my private beta access runs out and I open the "/quote/check-your-answers" page
    Then I should be on the private beta access page
    When I enter "nrfjourneytests@gmail.com" as my email address to access the service
    Then I should be taken to "/quote/check-your-answers"
    And I should see my responses on the Check Your Answers page

  @admin-sign-in-off
  Scenario: A user removed from the list is asked for their email address on their next request
    Given I am on the private beta users list in the admin
    When I add a new email address to the private beta users for a request by "Ada Lovelace" in "NRF2-1600"
    And I am on the private beta access page
    And I enter the new email address to access the service
    Then I should be on the start page
    When I am on the private beta users list in the admin
    And I remove the new email address from the private beta users for a request by "Tim Berners-Lee" in "NRF2-1700"
    And I open the "/cookies" page
    Then I should be on the private beta access page
