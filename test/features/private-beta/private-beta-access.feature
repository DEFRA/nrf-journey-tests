@regression
Feature: Private beta access

  Scenario: Entering an email address on the access page takes the user to the start page
    Given I am on the private beta access page
    When I enter "nrfjourneytests@gmail.com" as my email address to access the service
    Then I should be on the start page
