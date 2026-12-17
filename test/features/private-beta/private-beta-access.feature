@regression
Feature: Private beta access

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
